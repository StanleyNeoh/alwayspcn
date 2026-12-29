import { catalog } from "./catalog";
import { weather } from "./weather";
import { routing } from "./routing";
import { pcn } from "./pcn";
import { openWorkspace } from "./shell";
import { mapping } from "./mapping";
import { launch } from "./launcher";
import "./mapping/national.css";

launch(
  openWorkspace(
    document.querySelector("main")!,
    [mapping],
    "mapping",
    [pcn, routing, weather],
    catalog,
  ),
);
