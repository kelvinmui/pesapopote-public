/**
 * Pesapopote mobile app.
 *
 * Native client for the Fastify API (port 3001). No Stellar secret key lives
 * on this device and the app never submits Stellar transactions directly.
 *
 * @format
 */

import React, {useEffect, useState} from 'react';
import {StatusBar, View} from 'react-native';
import {DefaultTheme, NavigationContainer, createNavigationContainerRef} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {AuthProvider, useAuth} from './src/auth/AuthContext';
import {AnimatedSplash} from './src/components/AnimatedSplash';
import {ToastProvider} from './src/components/kit';
import {TabBar} from './src/components/TabBar';
import {NameScreen, VerifyScreen, WelcomeScreen} from './src/screens/Auth';
import {HomeScreen} from './src/screens/Home';
import {PotsScreen} from './src/screens/Pots';
import {CreatePotScreen} from './src/screens/CreatePot';
import {PotDetailScreen} from './src/screens/PotDetail';
import {MoneyScreen} from './src/screens/Money';
import {WithdrawScreen} from './src/screens/Withdraw';
import {AutopilotScreen, CreateRuleScreen} from './src/screens/Rules';
import {NotificationsScreen} from './src/screens/Notifications';
import {ActivityScreen, ReceiptScreen} from './src/screens/Activity';
import {ProfileScreen} from './src/screens/Profile';
import type {RootStackParamList, TabsParamList} from './src/navigation/types';
import {color} from './src/theme';
import {devShot} from './src/dev/shot';

const navigationRef = createNavigationContainerRef();
const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabsParamList>();
const navTheme = {...DefaultTheme, colors: {...DefaultTheme.colors, background: color.cream, card: color.cream}};
const renderTabBar = (props: React.ComponentProps<typeof TabBar>) => <TabBar {...props} />;

function AppTabs() {
  return (
    <Tabs.Navigator tabBar={renderTabBar} screenOptions={{headerShown: false}}>
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Pots" component={PotsScreen} />
      <Tabs.Screen name="Autopilot" component={AutopilotScreen} />
      <Tabs.Screen name="Activity" component={ActivityScreen} />
    </Tabs.Navigator>
  );
}

function RootNavigator() {
  const {state} = useAuth();
  useEffect(() => {
    const shot = devShot;
    if (shot?.route && state.status !== 'loading') {
      const t = setTimeout(() => (navigationRef as any).navigate(shot.route, shot.params), 300);
      return () => clearTimeout(t);
    }
  }, [state.status]);
  if (state.status === 'loading') {
    return <View style={{flex: 1, backgroundColor: color.ink}} />;
  }
  return (
    <RootStack.Navigator screenOptions={{headerShown: false, contentStyle: {backgroundColor: color.cream}}}>
      {state.status === 'signed-out' ? (
        <RootStack.Group>
          <RootStack.Screen name="Welcome" component={WelcomeScreen} />
          <RootStack.Screen name="Verify" component={VerifyScreen} />
          <RootStack.Screen name="Name" component={NameScreen} />
        </RootStack.Group>
      ) : (
        <RootStack.Group>
          <RootStack.Screen name="Tabs" component={AppTabs} />
          <RootStack.Screen name="PotDetail" component={PotDetailScreen} />
          <RootStack.Screen name="Money" component={MoneyScreen} />
          <RootStack.Screen name="Withdraw" component={WithdrawScreen} />
          <RootStack.Screen name="CreatePot" component={CreatePotScreen} />
          <RootStack.Screen name="CreateRule" component={CreateRuleScreen} />
          <RootStack.Screen name="Receipt" component={ReceiptScreen} />
          <RootStack.Screen name="Notifications" component={NotificationsScreen} />
          <RootStack.Screen name="Profile" component={ProfileScreen} />
        </RootStack.Group>
      )}
    </RootStack.Navigator>
  );
}

function App() {
  const [booted, setBooted] = useState(false);
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <AuthProvider>
        <ToastProvider>
          <NavigationContainer ref={navigationRef} theme={navTheme}>
            <RootNavigator />
          </NavigationContainer>
        </ToastProvider>
        {booted ? null : <AnimatedSplash onDone={() => setBooted(true)} />}
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default App;
