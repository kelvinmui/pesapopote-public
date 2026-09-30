/**
 * Pesapopote mobile app.
 *
 * Native client for the Fastify API (port 3001). No Stellar secret key lives
 * on this device and the app never submits Stellar transactions directly.
 *
 * @format
 */

import React, {useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, useColorScheme, View} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Activity, House, User, Wallet} from 'lucide-react-native';

import {AuthProvider, useAuth} from './src/auth/AuthContext';
import {AnimatedSplash} from './src/components/AnimatedSplash';
import {ProfileSetupScreen, PhoneScreen, VerifyScreen} from './src/screens/Auth';
import {DashboardScreen, PotsScreen} from './src/screens/Home';
import {CreatePotScreen} from './src/screens/CreatePot';
import {PotDetailScreen} from './src/screens/PotDetail';
import {AddMoneyScreen, CashOutScreen, MoveToPotScreen, TopUpScreen, WithdrawChoiceScreen, WithdrawScreen} from './src/screens/Money';
import {CreateRuleScreen, RulesScreen} from './src/screens/Rules';
import {NotificationsScreen} from './src/screens/Notifications';
import {ActivityDetailScreen, ActivityScreen} from './src/screens/Activity';
import {ProfileScreen} from './src/screens/Profile';
import type {RootStackParamList, TabsParamList} from './src/navigation/types';
import {darkPalette, lightPalette} from './src/theme';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabsParamList>();

function AppTabs() {
  const isDarkMode = useColorScheme() === 'dark';
  const palette = isDarkMode ? darkPalette : lightPalette;
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.textSecondary,
      }}>
      <Tabs.Screen
        name="Home"
        component={DashboardScreen}
        options={{
          title: 'Home',
          tabBarIcon: ({color, size}) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="Pots"
        component={PotsScreen}
        options={{
          title: 'Pots',
          tabBarIcon: ({color, size}) => <Wallet color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="Activity"
        component={ActivityScreen}
        options={{
          title: 'Activity',
          tabBarIcon: ({color, size}) => <Activity color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarIcon: ({color, size}) => <User color={color} size={size} />,
        }}
      />
    </Tabs.Navigator>
  );
}

function Splash() {
  return (
    <View style={[styles.splash, {backgroundColor: '#0C3B2E'}]}>
      <Text style={styles.brand}>PESAPOPOTE</Text>
      <ActivityIndicator size="small" color="#FFFFFF" />
    </View>
  );
}

function RootNavigator() {
  const {state} = useAuth();
  if (state.status === 'loading') {
    return <Splash />;
  }
  return (
    <RootStack.Navigator>
      {state.status === 'signed-out' ? (
        <RootStack.Group screenOptions={{headerShown: false}}>
          <RootStack.Screen name="Phone" component={PhoneScreen} />
          <RootStack.Screen name="Verify" component={VerifyScreen} />
          <RootStack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
        </RootStack.Group>
      ) : (
        <RootStack.Group>
          <RootStack.Screen
            name="Tabs"
            component={AppTabs}
            options={{headerShown: false}}
          />
          <RootStack.Screen name="PotDetail" component={PotDetailScreen} options={{title: 'Pot'}} />
          <RootStack.Screen name="AddMoney" component={AddMoneyScreen} options={{title: 'Add Money'}} />
          <RootStack.Screen name="Withdraw" component={WithdrawScreen} options={{title: 'Withdraw'}} />
          <RootStack.Screen name="TopUp" component={TopUpScreen} options={{title: 'Add Money'}} />
          <RootStack.Screen name="MoveToPot" component={MoveToPotScreen} options={{title: 'Move to Pot'}} />
          <RootStack.Screen name="WithdrawChoice" component={WithdrawChoiceScreen} options={{title: 'Withdraw'}} />
          <RootStack.Screen name="CashOut" component={CashOutScreen} options={{title: 'Withdraw'}} />
          <RootStack.Screen name="CreatePot" component={CreatePotScreen} options={{title: 'Create Pot'}} />
          <RootStack.Screen name="Rules" component={RulesScreen} options={{title: 'Savings Rules'}} />
          <RootStack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{title: 'Notifications'}}
          />
          <RootStack.Screen name="CreateRule" component={CreateRuleScreen} options={{title: 'Create Rule'}} />
          <RootStack.Screen
            name="ActivityDetail"
            component={ActivityDetailScreen}
            options={{title: 'Details'}}
          />
        </RootStack.Group>
      )}
    </RootStack.Navigator>
  );
}

function App() {
  const [booted, setBooted] = useState(false);
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
        {booted ? null : <AnimatedSplash onDone={() => setBooted(true)} />}
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    alignItems: 'center',
    flex: 1,
    gap: 16,
    justifyContent: 'center',
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 3,
  },
});

export default App;
