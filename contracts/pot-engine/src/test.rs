extern crate std;

use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, AuthorizedFunction, Ledger, MockAuth, MockAuthInvoke},
    token, Address, BytesN, Env, IntoVal,
};

use crate::{ContractError, PercentageRule, PotEngine, PotEngineClient, PotKind};

const TOKEN_SCALE: i128 = 100_000;

struct Fixture {
    env: Env,
    owner: Address,
    other: Address,
    contract_id: Address,
    token_id: Address,
}

impl Fixture {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000);

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let other = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(admin.clone());
        let token_id = asset.address();
        let contract_id = env.register(PotEngine, ());
        PotEngineClient::new(&env, &contract_id).initialize(&admin, &token_id, &TOKEN_SCALE);

        token::StellarAssetClient::new(&env, &token_id).mint(&owner, &(1_000_000 * TOKEN_SCALE));

        Self {
            env,
            owner,
            other,
            contract_id,
            token_id,
        }
    }

    fn client(&self) -> PotEngineClient<'_> {
        PotEngineClient::new(&self.env, &self.contract_id)
    }

    fn id(&self, value: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[value; 32])
    }

    fn create(
        &self,
        value: u8,
        kind: PotKind,
        target: Option<i128>,
        unlock_at: Option<u64>,
    ) -> BytesN<32> {
        let pot_id = self.id(value);
        self.client().create_pot(
            &self.owner,
            &pot_id,
            &kind,
            &target,
            &unlock_at,
            &self.id(value.saturating_add(100)),
        );
        pot_id
    }

    fn set_rule(&self, dest: &BytesN<32>, bps: u32, active: bool, op: u8) -> PercentageRule {
        self.client().set_percentage_rule(
            &self.owner,
            dest,
            &bps,
            &active,
            &self.id(op),
        )
    }
}

#[test]
fn initialization_requires_admin_authorization() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let token = Address::generate(&env);
    let contract_id = env.register(PotEngine, ());

    let result =
        PotEngineClient::new(&env, &contract_id).try_initialize(&admin, &token, &TOKEN_SCALE);

    assert!(result.is_err());
}

#[test]
fn creates_flexible_target_and_locked_pots() {
    let fixture = Fixture::new();

    let flexible = fixture.create(1, PotKind::Flexible, None, None);
    let target = fixture.create(2, PotKind::Target, Some(15_000_000), None);
    let locked = fixture.create(3, PotKind::Locked, Some(8_400_000), Some(2_000));

    assert_eq!(fixture.client().get_pot(&flexible).kind, PotKind::Flexible);
    assert_eq!(
        fixture.client().get_pot(&target).target_amount_minor,
        Some(15_000_000)
    );
    assert_eq!(fixture.client().get_pot(&locked).unlock_at, Some(2_000));
}

#[test]
fn rejects_invalid_pot_shapes() {
    let fixture = Fixture::new();

    assert_eq!(
        fixture.client().try_create_pot(
            &fixture.owner,
            &fixture.id(1),
            &PotKind::Flexible,
            &Some(100),
            &None,
            &fixture.id(101),
        ),
        Err(Ok(ContractError::InvalidPotShape))
    );
    assert_eq!(
        fixture.client().try_create_pot(
            &fixture.owner,
            &fixture.id(2),
            &PotKind::Target,
            &Some(0),
            &None,
            &fixture.id(102),
        ),
        Err(Ok(ContractError::InvalidTarget))
    );
    assert_eq!(
        fixture.client().try_create_pot(
            &fixture.owner,
            &fixture.id(3),
            &PotKind::Locked,
            &None,
            &Some(1_000),
            &fixture.id(103),
        ),
        Err(Ok(ContractError::InvalidUnlockTime))
    );
}

#[test]
fn flexible_pot_deposit_and_withdraw_move_tokens() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Flexible, None, None);
    let token = token::Client::new(&fixture.env, &fixture.token_id);

    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &10_000, &fixture.id(10));
    assert_eq!(fixture.client().balance(&pot_id), 10_000);
    assert_eq!(token.balance(&fixture.contract_id), 10_000 * TOKEN_SCALE);

    fixture
        .client()
        .withdraw(&fixture.owner, &pot_id, &2_000, &fixture.id(11));
    assert_eq!(fixture.client().balance(&pot_id), 8_000);
    assert_eq!(token.balance(&fixture.contract_id), 8_000 * TOKEN_SCALE);
}

#[test]
fn target_pot_remains_withdrawable() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Target, Some(15_000), None);

    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &10_000, &fixture.id(10));
    fixture
        .client()
        .withdraw(&fixture.owner, &pot_id, &1_000, &fixture.id(11));

    assert_eq!(fixture.client().balance(&pot_id), 9_000);
}

#[test]
fn rejects_wrong_owner_and_insufficient_balance() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Flexible, None, None);
    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &1_000, &fixture.id(10));

    assert_eq!(
        fixture
            .client()
            .try_withdraw(&fixture.other, &pot_id, &100, &fixture.id(11),),
        Err(Ok(ContractError::NotPotOwner))
    );
    assert_eq!(
        fixture
            .client()
            .try_withdraw(&fixture.owner, &pot_id, &1_001, &fixture.id(12),),
        Err(Ok(ContractError::InsufficientBalance))
    );
}

#[test]
fn rejects_zero_and_negative_amounts() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Flexible, None, None);

    assert_eq!(
        fixture
            .client()
            .try_deposit(&fixture.owner, &pot_id, &0, &fixture.id(10)),
        Err(Ok(ContractError::InvalidAmount))
    );
    assert_eq!(
        fixture
            .client()
            .try_withdraw(&fixture.owner, &pot_id, &-1, &fixture.id(11)),
        Err(Ok(ContractError::InvalidAmount))
    );
}

#[test]
fn locked_pot_rejects_withdrawal_before_unlock() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Locked, None, Some(2_000));
    let token = token::Client::new(&fixture.env, &fixture.token_id);
    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &10_000, &fixture.id(10));

    let owner_before = token.balance(&fixture.owner);
    let contract_before = token.balance(&fixture.contract_id);

    assert_eq!(
        fixture
            .client()
            .try_withdraw(&fixture.owner, &pot_id, &2_000, &fixture.id(11),),
        Err(Ok(ContractError::PotLocked))
    );
    assert_eq!(fixture.client().balance(&pot_id), 10_000);
    assert_eq!(token.balance(&fixture.owner), owner_before);
    assert_eq!(token.balance(&fixture.contract_id), contract_before);
}

#[test]
fn locked_pot_withdraws_at_unlock_boundary() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Locked, None, Some(2_000));
    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &10_000, &fixture.id(10));
    fixture.env.ledger().set_timestamp(2_000);

    fixture
        .client()
        .withdraw(&fixture.owner, &pot_id, &2_000, &fixture.id(11));

    assert_eq!(fixture.client().balance(&pot_id), 8_000);
}

#[test]
fn duplicate_operation_is_rejected_without_double_deposit() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Flexible, None, None);
    let operation_id = fixture.id(10);
    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &1_000, &operation_id);

    assert_eq!(
        fixture
            .client()
            .try_deposit(&fixture.owner, &pot_id, &1_000, &operation_id),
        Err(Ok(ContractError::DuplicateOperation))
    );
    assert_eq!(fixture.client().balance(&pot_id), 1_000);
}

#[test]
fn contract_custody_equals_sum_of_pot_balances() {
    let fixture = Fixture::new();
    let first = fixture.create(1, PotKind::Flexible, None, None);
    let second = fixture.create(2, PotKind::Target, Some(20_000), None);
    let token = token::Client::new(&fixture.env, &fixture.token_id);

    fixture
        .client()
        .deposit(&fixture.owner, &first, &10_000, &fixture.id(10));
    fixture
        .client()
        .deposit(&fixture.owner, &second, &5_000, &fixture.id(11));

    assert_eq!(
        fixture.client().balance(&first) + fixture.client().balance(&second),
        15_000
    );
    assert_eq!(
        token.balance(&fixture.contract_id),
        15_000 * TOKEN_SCALE
    );
}

#[test]
fn mutations_record_owner_authorization() {
    let fixture = Fixture::new();
    let pot_id = fixture.create(1, PotKind::Flexible, None, None);
    fixture
        .client()
        .deposit(&fixture.owner, &pot_id, &1_000, &fixture.id(10));

    let auths = fixture.env.auths();
    let (_, invocation) = auths
        .iter()
        .find(|(address, _)| address == &fixture.owner)
        .expect("owner authorization must be recorded");
    match &invocation.function {
        AuthorizedFunction::Contract((contract, fn_name, _)) => {
            assert_eq!(contract, &fixture.contract_id);
            assert_eq!(fn_name, &symbol_short!("deposit"));
        }
        _ => panic!("expected owner authorization on the Pot Engine deposit call"),
    }
}

#[test]
fn unmocked_mutation_fails_without_authorization() {    let env = Env::default();
    env.ledger().set_timestamp(1_000);

    let admin = Address::generate(&env);
    let owner = Address::generate(&env);
    let token_id = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let contract_id = env.register(PotEngine, ());
    let client = PotEngineClient::new(&env, &contract_id);

    env.mock_auths(&[MockAuth {
        address: &admin,
        invoke: &MockAuthInvoke {
            contract: &contract_id,
            fn_name: "initialize",
            args: (admin.clone(), token_id.clone(), TOKEN_SCALE).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    client.initialize(&admin, &token_id, &TOKEN_SCALE);

    let mint_amount: i128 = 10_000 * TOKEN_SCALE;
    env.mock_auths(&[MockAuth {
        address: &admin,
        invoke: &MockAuthInvoke {
            contract: &token_id,
            fn_name: "mint",
            args: (owner.clone(), mint_amount).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    token::StellarAssetClient::new(&env, &token_id).mint(&owner, &mint_amount);

    let result = client.try_create_pot(
        &owner,
        &BytesN::from_array(&env, &[7; 32]),
        &PotKind::Flexible,
        &None,
        &None,
        &BytesN::from_array(&env, &[107; 32]),
    );
    assert!(
        matches!(result, Err(Err(_))),
        "unmocked owner mutation must fail with a host authorization error"
    );
}

#[test]
fn direct_deposit_applies_active_rule_atomically() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    let laptop = fixture.create(2, PotKind::Target, Some(15_000_000), None);
    let token = token::Client::new(&fixture.env, &fixture.token_id);
    fixture.set_rule(&emergency, 1_000, true, 20);

    // A direct contract call (no server involved) must still split:
    // 20,000 minor units at 10% -> 18,000 laptop + 2,000 emergency.
    let source_balance = fixture
        .client()
        .deposit(&fixture.owner, &laptop, &20_000, &fixture.id(21));

    assert_eq!(source_balance, 18_000);
    assert_eq!(fixture.client().balance(&laptop), 18_000);
    assert_eq!(fixture.client().balance(&emergency), 2_000);
    assert_eq!(
        token.balance(&fixture.contract_id),
        20_000 * TOKEN_SCALE
    );
}

#[test]
fn dust_allocation_stays_in_source_pot() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    let laptop = fixture.create(2, PotKind::Flexible, None, None);
    fixture.set_rule(&emergency, 1_000, true, 20);

    // 10% of 1 minor unit floors to 0; the full unit stays in the source.
    fixture
        .client()
        .deposit(&fixture.owner, &laptop, &1, &fixture.id(21));

    assert_eq!(fixture.client().balance(&laptop), 1);
    assert_eq!(fixture.client().balance(&emergency), 0);
}

#[test]
fn source_equals_destination_credits_once() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    fixture.set_rule(&emergency, 1_000, true, 20);

    fixture
        .client()
        .deposit(&fixture.owner, &emergency, &10_000, &fixture.id(21));

    assert_eq!(fixture.client().balance(&emergency), 10_000);
}

#[test]
fn inactive_rule_does_not_allocate() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    let laptop = fixture.create(2, PotKind::Flexible, None, None);
    fixture.set_rule(&emergency, 1_000, false, 20);

    fixture
        .client()
        .deposit(&fixture.owner, &laptop, &10_000, &fixture.id(21));

    assert_eq!(fixture.client().balance(&laptop), 10_000);
    assert_eq!(fixture.client().balance(&emergency), 0);
}

#[test]
fn latest_rule_replaces_previous_percentage() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    let laptop = fixture.create(2, PotKind::Flexible, None, None);
    fixture.set_rule(&emergency, 1_000, true, 20);
    fixture.set_rule(&emergency, 2_000, true, 21);

    let rule = fixture.client().get_rule(&fixture.owner);
    assert_eq!(
        rule,
        Some(PercentageRule {
            owner: fixture.owner.clone(),
            destination_pot_id: emergency.clone(),
            percentage_bps: 2_000,
            active: true,
        })
    );

    fixture
        .client()
        .deposit(&fixture.owner, &laptop, &10_000, &fixture.id(22));
    assert_eq!(fixture.client().balance(&laptop), 8_000);
    assert_eq!(fixture.client().balance(&emergency), 2_000);
}

#[test]
fn get_rule_returns_none_without_rule() {
    let fixture = Fixture::new();
    assert_eq!(fixture.client().get_rule(&fixture.owner), None);
}

#[test]
fn rule_rejects_invalid_percentage() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);

    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.owner,
            &emergency,
            &0,
            &true,
            &fixture.id(20),
        ),
        Err(Ok(ContractError::InvalidPercentage))
    );
    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.owner,
            &emergency,
            &10_001,
            &true,
            &fixture.id(21),
        ),
        Err(Ok(ContractError::InvalidPercentage))
    );
}

#[test]
fn rule_rejects_foreign_and_missing_destination() {
    let fixture = Fixture::new();
    let own = fixture.create(1, PotKind::Flexible, None, None);
    let foreign_id = fixture.id(9);
    fixture.client().create_pot(
        &fixture.other,
        &foreign_id,
        &PotKind::Flexible,
        &None,
        &None,
        &fixture.id(109),
    );

    // Another user's pot cannot become this owner's rule destination.
    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.owner,
            &foreign_id,
            &1_000,
            &true,
            &fixture.id(20),
        ),
        Err(Ok(ContractError::NotPotOwner))
    );
    // A stranger cannot point a rule at this owner's pot either.
    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.other,
            &own,
            &1_000,
            &true,
            &fixture.id(21),
        ),
        Err(Ok(ContractError::NotPotOwner))
    );
    // A pot that does not exist is rejected.
    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.owner,
            &fixture.id(8),
            &1_000,
            &true,
            &fixture.id(22),
        ),
        Err(Ok(ContractError::PotNotFound))
    );
}

#[test]
fn rules_are_scoped_per_owner() {
    let fixture = Fixture::new();
    let own = fixture.create(1, PotKind::Flexible, None, None);
    let foreign_id = fixture.id(9);
    fixture.client().create_pot(
        &fixture.other,
        &foreign_id,
        &PotKind::Flexible,
        &None,
        &None,
        &fixture.id(109),
    );
    fixture.client().set_percentage_rule(
        &fixture.other,
        &foreign_id,
        &2_000,
        &true,
        &fixture.id(23),
    );
    fixture.set_rule(&own, 1_000, true, 20);

    assert_eq!(
        fixture.client().get_rule(&fixture.other),
        Some(PercentageRule {
            owner: fixture.other.clone(),
            destination_pot_id: foreign_id.clone(),
            percentage_bps: 2_000,
            active: true,
        })
    );
    assert_eq!(
        fixture.client().get_rule(&fixture.owner),
        Some(PercentageRule {
            owner: fixture.owner.clone(),
            destination_pot_id: own.clone(),
            percentage_bps: 1_000,
            active: true,
        })
    );
}

#[test]
fn duplicate_rule_operation_is_rejected() {
    let fixture = Fixture::new();
    let emergency = fixture.create(1, PotKind::Flexible, None, None);
    let operation_id = fixture.id(20);
    fixture.client().set_percentage_rule(
        &fixture.owner,
        &emergency,
        &1_000,
        &true,
        &operation_id,
    );

    assert_eq!(
        fixture.client().try_set_percentage_rule(
            &fixture.owner,
            &emergency,
            &2_000,
            &true,
            &operation_id,
        ),
        Err(Ok(ContractError::DuplicateOperation))
    );
    assert_eq!(
        fixture.client().get_rule(&fixture.owner),
        Some(PercentageRule {
            owner: fixture.owner.clone(),
            destination_pot_id: emergency.clone(),
            percentage_bps: 1_000,
            active: true,
        })
    );
}
