chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "generate",
    title: chrome.i18n.getMessage("menu"),
    contexts: ["editable"],
  });
});

chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === "generate") chrome.action.openPopup();
});
