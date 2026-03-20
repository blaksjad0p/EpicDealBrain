const path = require("path");

module.exports = {
  entry: {
    content: "./src/content/index.ts",
    background: "./src/background/index.ts",
    popup: "./src/popup/index.ts",
    options: "./src/options/index.ts",
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: "ts-loader",
        exclude: /node_modules/,
      },
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js"],
  },
  output: {
    filename: "[name].js",
    path: path.resolve(__dirname, "dist"),
    clean: true,
  },
};
