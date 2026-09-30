use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum ContractError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidTokenScale = 3,
    InvalidAmount = 4,
    ArithmeticOverflow = 5,
    PotAlreadyExists = 6,
    PotNotFound = 7,
    NotPotOwner = 8,
    InvalidTarget = 9,
    InvalidUnlockTime = 10,
    InvalidPotShape = 11,
    InsufficientBalance = 12,
    PotLocked = 13,
    DuplicateOperation = 14,
    InvalidPercentage = 15,
    RuleDestinationInvalid = 16,
}
