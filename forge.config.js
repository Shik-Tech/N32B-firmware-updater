const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');
const path = require("path");
const { version } = require('./package.json');

// Customer-facing processor name for macOS download file names.
const macProcessor = (arch) => ({ x64: 'Intel', arm64: 'Apple-Silicon' }[arch] || arch);

module.exports = {
  packagerConfig: {
    asar: true,
    // Keep only runtime files in app.asar. UI and build packages are devDependencies
    // (compiled into build/) and are pruned; these cover the rest. Paths start with '/'.
    ignore: [
      /^\/node_modules\/\.cache(\/|$)/,
      /^\/(\.github|scripts|assets|images|hexs|out)(\/|$)/,
      /^\/(README\.md|AGENTS\.md|LICENSE|yarn\.lock|package-lock\.json|\.rescriptsrc\.js)$/,
      /^\/\.(gitignore|nvmrc|node-version|tool-versions)$/,
      /^\/src\/(?!avr-flasher\.js$|avr109-chip\.js$)/,
      /^\/build\/.*\.map$/,
    ],
    extraResource: [
      './hexs'
    ],
    icon: path.resolve(__dirname, 'images/icon'),
    // macOS signing and notarization: only when the Apple secrets are set (CI).
    // Local builds without them are unsigned.
    ...(process.env.APPLE_ID ? {
      osxSign: {},
      osxNotarize: {
        appleId: process.env.APPLE_ID,
        appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD,
        teamId: process.env.APPLE_TEAM_ID,
      },
    } : {}),
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {},
    },
    {
      name: '@electron-forge/maker-deb',
      config: {},
    },
    {
      name: '@electron-forge/maker-rpm',
      config: {
        license: 'MIT'
      },
    },
    {
      name: '@electron-forge/maker-dmg',
      // One dmg per processor, e.g. N32B-Firmware-Updater-3.0.6-Intel.dmg
      config: (arch) => ({
        name: `N32B-Firmware-Updater-${version}-${macProcessor(arch)}`,
        title: 'N32B Firmware Updater',
      }),
    },
  ],
  plugins: [
    {
      name: '@electron-forge/plugin-auto-unpack-natives',
      config: {},
    },
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
  publishers: [
    {
      name: '@electron-forge/publisher-github',
      config: {
        repository: {
          owner: process.env.GITHUB_REPOSITORY_OWNER || 'Shik-Tech',
          name: process.env.GITHUB_REPOSITORY_NAME || 'N32B-firmware-updater'
        },
        prerelease: false,
        draft: true
        // The token will be read from the GITHUB_TOKEN env variable
      }
    }
  ],
};
