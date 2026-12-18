// The app's entry point (package.json "main"; task 34, as weAndMe's and eventDrawMe's). Until
// task 34 "main" was node_modules/expo/AppEntry.js, which does the same from inside
// node_modules; an entry point of our own is every public app's (~/_mycode/_docs/BUILD-SCHEMA.md
// §6). metro.config.js reads "main" for its web fix, so the two cannot drift apart.
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
