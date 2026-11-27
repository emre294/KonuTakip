// Gradle passes the entry relative to this app, so Metro resolves it from the same root.
process.env.EXPO_NO_METRO_WORKSPACE_ROOT = "1";

const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// pnpm links Expo and shared packages to the workspace node_modules.
const workspaceRoot = path.resolve(__dirname, '../..');
config.watchFolders = [...new Set([...config.watchFolders, workspaceRoot])];

config.resolver = {
  ...config.resolver,
  extraNodeModules: {
    ...config.resolver?.extraNodeModules,
    punycode: require.resolve('punycode/'),
    buffer: require.resolve('buffer/'),
    assert: require.resolve('assert/'),
  },
};

module.exports = config;
