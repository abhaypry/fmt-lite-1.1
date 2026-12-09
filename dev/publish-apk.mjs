// Put the release APK on the website so installed apps update themselves (android/.../Updater.java):
//   client/public/app/Sodabook.apk  +  client/public/android.json
// Run after `gradlew assembleRelease`, then push (the Pages workflow deploys both).
//   node dev/publish-apk.mjs ["what is new"]
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8');
const versionCode = +gradle.match(/versionCode\s*=\s*(\d+)/)[1];
const versionName = gradle.match(/versionName\s*=\s*'([^']+)'/)[1];
const apk = join(root, 'android/app/build/outputs/apk/release/app-release.apk');
const meta = JSON.parse(readFileSync(join(dirname(apk), 'output-metadata.json'), 'utf8'));
const built = meta.elements?.[0]?.versionCode;
if (built !== versionCode) throw new Error(`release APK is versionCode ${built}, build.gradle says ${versionCode}: run gradlew assembleRelease`);

mkdirSync(join(root, 'client/public/app'), { recursive: true });
copyFileSync(apk, join(root, 'client/public/app/Sodabook.apk'));
const info = { versionCode, versionName, apk: 'app/Sodabook.apk', notes: process.argv[2] || '' };
writeFileSync(join(root, 'client/public/android.json'), JSON.stringify(info, null, 2) + '\n');
console.log(`published Sodabook ${versionName} (${versionCode}), ${Math.round(statSync(apk).size / 1024)} KB`);
