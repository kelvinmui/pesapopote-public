export type RootStackParamList = {
  Welcome: undefined;
  Verify: {phone: string};
  Name: {phone: string; code: string};
  Tabs: {screen?: keyof TabsParamList} | undefined;
  PotDetail: {potId: string};
  /** Unified Add / Move flow. `destId` is a pot id or 'wallet' (add mode only). */
  Money: {mode: 'add' | 'move'; destId?: string};
  /** `sourceId` is a pot id or 'wallet'; omitted, the flow starts on the source list. */
  Withdraw: {sourceId?: string} | undefined;
  /** `category` is an icon key from CATEGORIES in data/visual.ts. */
  CreatePot: {category?: string} | undefined;
  CreateRule: {potId?: string} | undefined;
  Receipt: {activityId: string};
  Notifications: undefined;
  Profile: undefined;
};

export type TabsParamList = {
  Home: undefined;
  Pots: undefined;
  Autopilot: undefined;
  Activity: undefined;
};
