import {useEffect,useState} from "react";
import {Alert,Text} from "react-native";
import {digestStringAsync,CryptoDigestAlgorithm} from "expo-crypto";
import type {DatasetPlugin} from "../web/shell";
import type {Sketch,Point} from "../web/mapping/contract";
import type {Mode} from "../web/routing/graph";
import {Action,Row} from "./ui";
import {routing} from "./routing";

export type Tool={name:string;Panel:(props:{map:Sketch})=>React.JSX.Element};
type Trip={points:Point[];mode:Mode;tolerance:string;weights:Record<string,number>};
export const planner:DatasetPlugin<Tool>={
 id:"routing",version:"0.1.0",dataset:"graph",
 contribute(read,saved,launch){
 const calculate=routing(read,s=>digestStringAsync(CryptoDigestAlgorithm.SHA256,s));
 let trip:Trip|undefined;
 saved.register("Route",value=>{
 const item=value as Trip;
 if(!Array.isArray(item.points)||item.points.length<2||!item.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||!["walking","cycling"].includes(item.mode)||!["0","10","20","50","100"].includes(item.tolerance)||!Object.values(item.weights).every(w=>Number.isFinite(w)&&Math.abs(w)<=1))throw Error();
 trip=item;launch()
 });
 return {name:"Plan route",Panel({map}){
 const [points,set]=useState<Point[]>(trip?.points??[]);
 const [mode,travel]=useState<Mode>(trip?.mode??"walking");
 const [tolerance,adjust]=useState(trip?.tolerance??"10");
 const [weights,prefer]=useState(trip?.weights??{pcn:0});
 const [routes,show]=useState<Awaited<ReturnType<typeof calculate>>>([]);
 const [loading,start]=useState(false);
 const [controller]=useState(()=>new AbortController());
 useEffect(()=>{
 if(trip)map.fit(trip.points);
 trip=undefined;
 return ()=>{controller.abort();map.select(()=>{});map.draw([])}
 },[map,controller]);
 useEffect(()=>{
 show([]);map.draw(points);
 map.select(p=>{if(!loading)set(old=>[...old,p])});
 },[points,mode,weights,tolerance,map]);
 async function plan(){
 start(true);
 try{
 const results=await calculate({origin:points[0],destination:points[points.length-1],waypoints:points.slice(1,-1),mode,weights,tolerance:Number(tolerance)},controller.signal);
 if(!controller.signal.aborted){show(results);map.draw(points,results[0].geometry);map.fit(results[0].geometry)}
 }catch(e){if(!controller.signal.aborted)Alert.alert(String(e))}finally{start(false)}
 }
 if(loading)return <Text>Checking graph and calculating on device…</Text>;
 return <>
 <Text>Tap the map to add stops · {points.length} selected. Trial coverage is limited to Lornie.</Text>
 <Row><Action run={()=>{const pair:Point[]=[[103.822176,1.340493],[103.827931,1.341192]];set(pair);map.fit(pair)}}>Lornie example</Action>
 <Action run={()=>set([])}>Clear</Action>
 <Action run={()=>set(points.slice(0,-1))}>Undo</Action></Row>
 <Row>{(["walking","cycling"] as const).map(m=><Action key={m} selected={mode===m} run={()=>travel(m)}>{m}</Action>)}</Row>
 <Row>{["Avoid PCN","Neutral","Prefer PCN"].map((name,i)=><Action key={name} selected={weights.pcn===i-1} run={()=>prefer({...weights,pcn:i-1})}>{name}</Action>)}</Row>
 <Row><Text>Alternatives</Text>{["0","10","20","50","100"].map(n=><Action key={n} selected={tolerance===n} run={()=>adjust(n)}>{n}%</Action>)}</Row>
 {points.length>=2&&<Row><Action selected run={plan}>Calculate route</Action><Action run={()=>saved.save("Route","My route",{points,mode,tolerance,weights})}>Save route</Action></Row>}
 {routes.map((route,i)=><Action key={i} run={()=>map.draw(points,route.geometry)}>{Math.round(route.metres)} m · {route.minutes} min · Score {route.score.toFixed(1)}</Action>)}
 {routes.length>0&&<Text>{routes[0].warning}</Text>}
 </>
 }};
 }
}
