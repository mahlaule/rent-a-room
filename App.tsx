import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

// NavigationContainer manages navigation throughout the app.
import { NavigationContainer } from '@react-navigation/native';

// Import our authentication and main navigation.
import RootNavigator from './src/navigation/RootNavigator';

export default function App() {
  return (
    <NavigationContainer>
      {/* RootNavigator decides whether to show Login or Home. */}
      <RootNavigator />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
