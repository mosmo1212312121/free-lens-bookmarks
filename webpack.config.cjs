const path = require("node:path");

const config = {
  context: __dirname,
  experiments: { outputModule: true },
  target: "electron-renderer",
  devtool: false,
  module: {
    rules: [{ test: /\.tsx?$/, loader: "ts-loader", exclude: /node_modules/ }],
  },
  resolve: { extensions: [".tsx", ".ts", ".js"] },
  externals: {
    "@freelensapp/extensions": "var globalThis.FreelensExtensionApi",
    react: "var globalThis.FreelensExtensionApi.React",
    "react-dom": "var globalThis.FreelensExtensionApi.ReactDom",
    mobx: "var globalThis.FreelensExtensionApi.Mobx",
    "mobx-react": "var globalThis.FreelensExtensionApi.MobxReact",
  },
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].js",
    library: { type: "module" },
    globalObject: "this",
  },
};

module.exports = [
  { ...config, entry: { main: "./src/main.ts" }, target: "electron-main" },
  { ...config, entry: { renderer: "./src/renderer.tsx" } },
];
