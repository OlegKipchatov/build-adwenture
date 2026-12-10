import {fresh,migrate,nextMap} from './engine.js';
export const generate=({mode,state})=>{
  if(mode==='next'){nextMap(state);return state;}
  if(mode==='prestige')return fresh(state.perks,state.bank);
  return state?migrate(state):fresh();
};
