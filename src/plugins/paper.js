// The old paper kit's CSS properties, defined as pixel-art enamel surfaces and hand-pixelled marks (src/ui/paper.js: no
// paper UI anywhere, no flat modern cards either). Loaded with the plugins, so every panel that still names them is a
// pixel-art enamel card from the first frame of play.
import { installPaper } from '../ui/paper.js';

installPaper();
export function install() {}
