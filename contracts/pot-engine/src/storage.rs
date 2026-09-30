use soroban_sdk::{contracttype, Address, BytesN, Env};

use crate::{ContractError, Pot};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub token: Address,
    pub token_scale: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PercentageRule {
    pub owner: Address,
    pub destination_pot_id: BytesN<32>,
    pub percentage_bps: u32,
    pub active: bool,
}

#[contracttype]
pub enum DataKey {
    Config,
    Pot(BytesN<32>),
    Rule(Address),
    ProcessedOperation(BytesN<32>),
}

pub fn has_config(env: &Env) -> bool {
    env.storage().instance().has(&DataKey::Config)
}

pub fn read_config(env: &Env) -> Result<Config, ContractError> {
    env.storage()
        .instance()
        .get(&DataKey::Config)
        .ok_or(ContractError::NotInitialized)
}

pub fn write_config(env: &Env, config: &Config) {
    env.storage().instance().set(&DataKey::Config, config);
}

pub fn has_pot(env: &Env, pot_id: &BytesN<32>) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Pot(pot_id.clone()))
}

pub fn read_pot(env: &Env, pot_id: &BytesN<32>) -> Result<Pot, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Pot(pot_id.clone()))
        .ok_or(ContractError::PotNotFound)
}

pub fn write_pot(env: &Env, pot: &Pot) {
    env.storage()
        .persistent()
        .set(&DataKey::Pot(pot.id.clone()), pot);
}

pub fn read_percentage_rule(env: &Env, owner: &Address) -> Option<PercentageRule> {
    env.storage().persistent().get(&DataKey::Rule(owner.clone()))
}

pub fn write_percentage_rule(env: &Env, rule: &PercentageRule) {
    env.storage()
        .persistent()
        .set(&DataKey::Rule(rule.owner.clone()), rule);
}

pub fn ensure_new_operation(env: &Env, operation_id: &BytesN<32>) -> Result<(), ContractError> {
    if env
        .storage()
        .persistent()
        .has(&DataKey::ProcessedOperation(operation_id.clone()))
    {
        return Err(ContractError::DuplicateOperation);
    }
    Ok(())
}

pub fn mark_operation_processed(env: &Env, operation_id: &BytesN<32>) {
    env.storage()
        .persistent()
        .set(&DataKey::ProcessedOperation(operation_id.clone()), &true);
}
