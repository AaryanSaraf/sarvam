const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// What the app and the website have in common. It uses the app's own copy of React
const shared = path.resolve(__dirname, "../shared");
config.watchFolders = [shared];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
// "paths" in tsconfig.json is only for TypeScript, because it finds React's types there and not React
config.resolver.resolveRequest = (context, name, platform) =>
  context.resolveRequest(context, name.replace(/^@shared\//, `${shared}/`), platform);

module.exports = config;
