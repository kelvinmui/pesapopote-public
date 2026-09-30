module.exports = {
  preset: '@react-native/jest-preset',
  // lucide-react-native ships ESM (.mjs) that the default transform ignores;
  // map it to the CJS build for tests.
  moduleNameMapper: {
    '^lucide-react-native$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg|lucide-react-native|@react-native-async-storage)/)',
  ],
};
