#![no_std]

mod error;
mod storage;

pub use error::ContractError;
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, BytesN, Env};
use storage::{
    ensure_new_operation, has_config, has_pot, mark_operation_processed, read_config, read_pot,
    write_config, write_pot, Config,
};
use storage::{read_percentage_rule, write_percentage_rule, PercentageRule};

/// Basis-point denominator: 10% = 1,000 bps.
const BPS_DENOMINATOR: i128 = 10_000;
/// MVP allows at most one rule per owner; the rule is keyed by owner address.
const MAX_PERCENTAGE_BPS: u32 = 10_000;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PotKind {
    Flexible,
    Target,
    Locked,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pot {
    pub id: BytesN<32>,
    pub owner: Address,
    pub kind: PotKind,
    pub target_amount_minor: Option<i128>,
    pub unlock_at: Option<u64>,
    pub balance_minor: i128,
    pub active: bool,
}

#[contract]
pub struct PotEngine;

#[contractimpl]
impl PotEngine {
    pub fn initialize(
        env: Env,
        admin: Address,
        token: Address,
        token_scale: i128,
    ) -> Result<(), ContractError> {
        if has_config(&env) {
            return Err(ContractError::AlreadyInitialized);
        }
        if token_scale <= 0 {
            return Err(ContractError::InvalidTokenScale);
        }

        admin.require_auth();
        write_config(
            &env,
            &Config {
                admin,
                token,
                token_scale,
            },
        );
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_pot(
        env: Env,
        owner: Address,
        pot_id: BytesN<32>,
        kind: PotKind,
        target_amount_minor: Option<i128>,
        unlock_at: Option<u64>,
        operation_id: BytesN<32>,
    ) -> Result<Pot, ContractError> {
        read_config(&env)?;
        owner.require_auth();
        ensure_new_operation(&env, &operation_id)?;

        if has_pot(&env, &pot_id) {
            return Err(ContractError::PotAlreadyExists);
        }
        Self::validate_pot_shape(&env, &kind, target_amount_minor, unlock_at)?;

        let pot = Pot {
            id: pot_id,
            owner,
            kind,
            target_amount_minor,
            unlock_at,
            balance_minor: 0,
            active: true,
        };
        write_pot(&env, &pot);
        mark_operation_processed(&env, &operation_id);
        Ok(pot)
    }

    pub fn deposit(
        env: Env,
        owner: Address,
        pot_id: BytesN<32>,
        amount_minor: i128,
        operation_id: BytesN<32>,
    ) -> Result<i128, ContractError> {
        let config = read_config(&env)?;
        owner.require_auth();
        ensure_new_operation(&env, &operation_id)?;
        Self::validate_positive_amount(amount_minor)?;

        let mut pot = read_pot(&env, &pot_id)?;
        Self::ensure_owner(&pot, &owner)?;

        // The contract reads the active rule itself, so a direct invocation
        // cannot silently bypass it. The split is deducted from the funding
        // amount: e.g. 20,000 at 10% credits 18,000 to the source pot and
        // 2,000 to the destination, atomically. Fractional-cent remainders
        // stay in the source pot. Credited balances never recurse into
        // further rules.
        let mut credit_source = amount_minor;
        let mut destination: Option<Pot> = None;
        if let Some(rule) = read_percentage_rule(&env, &owner) {
            if rule.active && rule.destination_pot_id != pot_id {
                let mut dest = read_pot(&env, &rule.destination_pot_id)?;
                Self::ensure_owner(&dest, &owner)?;
                if !dest.active {
                    return Err(ContractError::RuleDestinationInvalid);
                }
                let allocation = amount_minor
                    .checked_mul(rule.percentage_bps as i128)
                    .ok_or(ContractError::ArithmeticOverflow)?
                    .checked_div(BPS_DENOMINATOR)
                    .ok_or(ContractError::ArithmeticOverflow)?;
                if allocation > 0 {
                    dest.balance_minor = dest
                        .balance_minor
                        .checked_add(allocation)
                        .ok_or(ContractError::ArithmeticOverflow)?;
                    credit_source = amount_minor
                        .checked_sub(allocation)
                        .ok_or(ContractError::ArithmeticOverflow)?;
                    destination = Some(dest);
                }
            }
        }

        let token_amount = amount_minor
            .checked_mul(config.token_scale)
            .ok_or(ContractError::ArithmeticOverflow)?;
        let next_balance = pot
            .balance_minor
            .checked_add(credit_source)
            .ok_or(ContractError::ArithmeticOverflow)?;

        token::Client::new(&env, &config.token).transfer(
            &owner,
            env.current_contract_address(),
            &token_amount,
        );
        pot.balance_minor = next_balance;
        write_pot(&env, &pot);
        if let Some(dest) = destination {
            write_pot(&env, &dest);
        }
        mark_operation_processed(&env, &operation_id);
        Ok(next_balance)
    }

    pub fn withdraw(
        env: Env,
        owner: Address,
        pot_id: BytesN<32>,
        amount_minor: i128,
        operation_id: BytesN<32>,
    ) -> Result<i128, ContractError> {
        let config = read_config(&env)?;
        owner.require_auth();
        ensure_new_operation(&env, &operation_id)?;
        Self::validate_positive_amount(amount_minor)?;

        let mut pot = read_pot(&env, &pot_id)?;
        Self::ensure_owner(&pot, &owner)?;
        if let PotKind::Locked = pot.kind {
            let unlock_at = pot.unlock_at.ok_or(ContractError::InvalidPotShape)?;
            if env.ledger().timestamp() < unlock_at {
                return Err(ContractError::PotLocked);
            }
        }
        if pot.balance_minor < amount_minor {
            return Err(ContractError::InsufficientBalance);
        }

        let token_amount = amount_minor
            .checked_mul(config.token_scale)
            .ok_or(ContractError::ArithmeticOverflow)?;
        let next_balance = pot
            .balance_minor
            .checked_sub(amount_minor)
            .ok_or(ContractError::ArithmeticOverflow)?;

        pot.balance_minor = next_balance;
        write_pot(&env, &pot);
        token::Client::new(&env, &config.token).transfer(
            &env.current_contract_address(),
            &owner,
            &token_amount,
        );
        mark_operation_processed(&env, &operation_id);
        Ok(next_balance)
    }

    pub fn get_pot(env: Env, pot_id: BytesN<32>) -> Result<Pot, ContractError> {
        read_config(&env)?;
        read_pot(&env, &pot_id)
    }

    pub fn set_percentage_rule(
        env: Env,
        owner: Address,
        destination_pot_id: BytesN<32>,
        percentage_bps: u32,
        active: bool,
        operation_id: BytesN<32>,
    ) -> Result<PercentageRule, ContractError> {
        read_config(&env)?;
        owner.require_auth();
        ensure_new_operation(&env, &operation_id)?;
        if percentage_bps == 0 || percentage_bps > MAX_PERCENTAGE_BPS {
            return Err(ContractError::InvalidPercentage);
        }

        let destination = read_pot(&env, &destination_pot_id)?;
        Self::ensure_owner(&destination, &owner)?;
        if !destination.active {
            return Err(ContractError::RuleDestinationInvalid);
        }

        let rule = PercentageRule {
            owner,
            destination_pot_id,
            percentage_bps,
            active,
        };
        write_percentage_rule(&env, &rule);
        mark_operation_processed(&env, &operation_id);
        Ok(rule)
    }

    pub fn get_rule(env: Env, owner: Address) -> Result<Option<PercentageRule>, ContractError> {
        read_config(&env)?;
        Ok(read_percentage_rule(&env, &owner))
    }

    pub fn balance(env: Env, pot_id: BytesN<32>) -> Result<i128, ContractError> {
        Ok(Self::get_pot(env, pot_id)?.balance_minor)
    }

    fn validate_positive_amount(amount_minor: i128) -> Result<(), ContractError> {
        if amount_minor <= 0 {
            return Err(ContractError::InvalidAmount);
        }
        Ok(())
    }

    fn ensure_owner(pot: &Pot, owner: &Address) -> Result<(), ContractError> {
        if &pot.owner != owner {
            return Err(ContractError::NotPotOwner);
        }
        Ok(())
    }

    fn validate_pot_shape(
        env: &Env,
        kind: &PotKind,
        target_amount_minor: Option<i128>,
        unlock_at: Option<u64>,
    ) -> Result<(), ContractError> {
        match kind {
            PotKind::Flexible => {
                if target_amount_minor.is_some() || unlock_at.is_some() {
                    return Err(ContractError::InvalidPotShape);
                }
            }
            PotKind::Target => {
                if unlock_at.is_some() {
                    return Err(ContractError::InvalidPotShape);
                }
                if target_amount_minor.is_none_or(|target| target <= 0) {
                    return Err(ContractError::InvalidTarget);
                }
            }
            PotKind::Locked => {
                if target_amount_minor.is_some_and(|target| target <= 0) {
                    return Err(ContractError::InvalidTarget);
                }
                if unlock_at.is_none_or(|timestamp| timestamp <= env.ledger().timestamp()) {
                    return Err(ContractError::InvalidUnlockTime);
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod test;
