import { pcn } from "./pcn";
import { openWorkspace } from "./shell";
import { mapping } from "./mapping";

openWorkspace(document.querySelector("main")!, [mapping], "mapping", [pcn]);
import "./account";
