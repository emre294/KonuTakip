const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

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
