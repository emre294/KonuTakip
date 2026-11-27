const expoPreset = require.resolve("babel-preset-expo", {
  paths: [require.resolve("expo/package.json")],
});

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [[expoPreset, { unstable_transformImportMeta: true }]],
  };
};
