export type LayoutPreference = "auto" | "phone" | "desktop";
export type DeviceLayout = { layout:"phone"|"desktop"; desktopSiteHint:boolean; wideDesktop:boolean };
export function resolveDeviceLayout(input:{preference:LayoutPreference;coarsePointer:boolean;maxTouchPoints:number;screenWidth:number;innerWidth:number;visualViewportWidth:number}):DeviceLayout {
  const touchPhone=input.coarsePointer || (input.maxTouchPoints>0 && input.screenWidth>0 && input.screenWidth<=600);
  const desktopSiteHint=touchPhone && input.coarsePointer && Math.max(input.innerWidth,input.visualViewportWidth)>input.screenWidth*1.35;
  const layout=input.preference==="phone"?"phone":input.preference==="desktop"?"desktop":touchPhone?"phone":"desktop";
  return {layout,desktopSiteHint:input.preference==="auto"&&desktopSiteHint,wideDesktop:input.preference==="desktop"};
}
