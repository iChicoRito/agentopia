import {Config} from '@remotion/cli/config';

Config.setConcurrency(4);
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setVideoImageFormat('png');
Config.setStillImageFormat('png');
Config.setColorSpace('bt709');
Config.setAudioCodec('aac');
Config.setSampleRate(48000);
Config.setCrf(16);
Config.setAudioBitrate('320k');
Config.setX264Preset('medium');
Config.overrideWebpackConfig(config => ({
  ...config,
  module: {
    ...config.module,
    rules: [
      ...(config.module?.rules ?? []),
      {test: /\.(tmj|tsj)$/, resourceQuery: /raw/, type: 'asset/source'},
    ],
  },
}));
