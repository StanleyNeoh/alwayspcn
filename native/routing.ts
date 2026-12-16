import {decodeGraph} from "../web/routing/graph";
import type {Read} from "../web/routing/load";
import {alternatives,type Request} from "../web/routing/solve";

export function routing(read:Read,hash:(input:string)=>Promise<string>){
 return async(input:Request,signal:AbortSignal)=>{
 const data=await read(new URLSearchParams(),signal);
 if(!data.ok)throw Error("Routing data unavailable");
 const graph=await decodeGraph(await data.text(),hash);
 if(signal.aborted)throw Error("Cancelled");
 return alternatives(graph,input);
 }
}
