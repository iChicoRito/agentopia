/**
 * The app's version, from package.json: the title screen shows it small in the bottom-right corner.
 * src-tauri/tauri.conf.json and src-tauri/Cargo.toml carry the same version; bump all three for a release.
 */
import { version } from "../../package.json";

export const APP_VERSION: string = version;
