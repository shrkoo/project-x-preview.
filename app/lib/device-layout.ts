export type LayoutPreference = "auto" | "phone" | "desktop";
export type DeviceLayout = { layout:"phone"|"desktop"; desktopSiteHint:boolean };
export function resolveDeviceLayout(input:{preference:LayoutPreference;coarsePointer:boolean;maxTouchPoints:number;screenWidth:number;innerWidth:number;visualViewportWidth:number}):DeviceLayout {
  const touchPhone=input.coarsePointer || (input.maxTouchPoints>0 && input.screenWidth>0 && input.screenWidth<=600);
  const desktopSiteHint=touchPhone && input.coarsePointer && input.innerWidth>Math.max(input.screenWidth,input.visualViewportWidth)*1.35;
  const layout=input.preference==="phone"?"phone":input.preference==="desktop"?"desktop":touchPhone?"phone":"desktop";
  return {layout,desktopSiteHint:input.preference==="auto"&&desktopSiteHint};
}
