// Monorepo: Metro должен видеть packages/shared и node_modules в корне
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const root = path.resolve(projectRoot, "../..");
const config = getDefaultConfig(projectRoot);

config.watchFolders = [root];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules"), path.resolve(root, "node_modules")];
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
