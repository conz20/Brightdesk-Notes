'use strict';
const PRODUCT_ICON_PATHS=Object.freeze({
 pages:'assets/product-icons/pages.svg',sheets:'assets/product-icons/sheets.svg',
 slides:'assets/product-icons/decks.svg',notes:'assets/product-icons/notes.svg',
 database:'assets/product-icons/database.svg',forms:'assets/product-icons/forms.svg',
 lists:'assets/product-icons/lists.svg',planner:'assets/product-icons/planner.svg',
 todo:'assets/product-icons/todo.svg',loop:'assets/product-icons/workspace.svg'
});
function getProductIconPath(appId){
 const iconPath=PRODUCT_ICON_PATHS[appId];
 if(!iconPath) throw new RangeError(`Unknown Brightdesk product icon: ${appId}`);
 return iconPath;
}
const api=Object.freeze({PRODUCT_ICON_PATHS,getProductIconPath});
if(typeof window!=='undefined') window.BrightdeskProductIcons=api;
if(typeof module!=='undefined'&&module.exports) module.exports=api;
