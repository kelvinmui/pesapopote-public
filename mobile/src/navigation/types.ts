export type RootStackParamList = {
  Tabs: undefined;
  Phone: undefined;
  Verify: {phone: string};
  ProfileSetup: {phone: string; code: string};
  PotDetail: {potId: string};
  AddMoney: {potId: string; potName: string};
  Withdraw: {potId: string; potName: string; balanceMinor: string};
  TopUp: undefined;
  MoveToPot: {amount?: string};
  WithdrawChoice: undefined;
  CashOut: {balanceMinor: string};
  CreatePot: undefined;
  Rules: undefined;
  CreateRule: undefined;
  Notifications: undefined;
  ActivityDetail: {activityId: string};
};

export type TabsParamList = {
  Home: undefined;
  Pots: undefined;
  Activity: undefined;
  Profile: undefined;
};
