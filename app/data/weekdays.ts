export type WeekStartCode="sunday"|"monday"|"tuesday"|"wednesday"|"thursday"|"friday"|"saturday";
export const weekdays:{code:WeekStartCode;name:string;nativeName:string;isoDay:number}[]=[
 {code:"sunday",name:"Sunday",nativeName:"Sunday",isoDay:7},
 {code:"monday",name:"Monday",nativeName:"Monday",isoDay:1},
 {code:"tuesday",name:"Tuesday",nativeName:"Tuesday",isoDay:2},
 {code:"wednesday",name:"Wednesday",nativeName:"Wednesday",isoDay:3},
 {code:"thursday",name:"Thursday",nativeName:"Thursday",isoDay:4},
 {code:"friday",name:"Friday",nativeName:"Friday",isoDay:5},
 {code:"saturday",name:"Saturday",nativeName:"Saturday",isoDay:6}
];
export const weekStartCodes=new Set<string>(weekdays.map(item=>item.code));
