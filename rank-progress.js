/* Presentation-only, uses the existing nextDay timeline totals. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.RankProgress=api;})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  function goals(rank,sum){
    const goal=(kind,label,target)=>({kind,label,target,remaining:Math.max(0,target-sum)});
    return [goal("keep","キープ",12),...(rank==="S3"?[]:[goal("up","アップ",18)])];
  }
  function describe(day,{editor=false,today=false}={}){
    const rank=day.before.rank,actual=day.entry.actual!=null,projected=editor||actual;
    const sum=projected?day.sum:day.before.sum;
    const estimated=!!day.priorAssumed||(editor&&!actual);
    const basis=(editor?(actual?"実績入力反映後":"計画反映後（未保存）"):actual?"実績入力反映後":today?"前日まで（今日の実績未入力）":"日付開始時の計画値")+(day.priorAssumed?"・過去の計画含む":"");
    const settle=projected&&Boolean(day.result)&&!day.shortage;
    const remainingText=settle?"判定日":projected?"集計残り "+(day.next.left+1)+"日":"集計残り "+(day.before.left+1)+"日（当日含む）";
    const pass=projected?day.pass:Math.min(10,day.stock);
    const resultText=day.shortage?"スキパ不足":settle?(estimated?"判定見込 ":"判定 ")+day.result+(day.next.rank!==rank?" → "+day.next.rank:""):"";
    const afterText=!editor&&!actual&&!day.shortage?((today?"今日":"当日")+" "+(day.plan==="スキパ"?"スキパ":"＋"+day.plan)+"予定なら "+goals(rank,day.sum).map(g=>g.label+" "+(g.remaining===0?"到達":"あと"+g.remaining+"pt")).join(" ／ ")+(day.result?" ・ "+day.result+"見込":"")):"";
    return {rank,sum,basis,estimated,goals:goals(rank,sum),remainingText,pass,resultText,afterText};
  }
  return {goals,describe};
});
