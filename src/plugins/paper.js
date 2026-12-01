// The old paper kit's CSS properties, defined as plain modern values (src/ui/paper.js: no paper UI anywhere). Loaded with
// the plugins, so every panel that still names them is a clean card from the first frame of play.
import { installPaper } from '../ui/paper.js';

installPaper();
export function install() {}
