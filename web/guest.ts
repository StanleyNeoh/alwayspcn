import { openWorkspace } from "./shell";
import { mapping } from "./mapping";

openWorkspace(document.querySelector("main")!, [mapping], "mapping");
