export const parseUserAgent = (uaString = "") => {
    const ua = String(uaString);

    let browser = "Web Browser";
    if (/OPR|Opera/i.test(ua)) browser = "Opera";
    else if (/Edg/i.test(ua)) browser = "Microsoft Edge";
    else if (/Chrome/i.test(ua) && !/Chromium/i.test(ua)) browser = "Google Chrome";
    else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";
    else if (/Firefox/i.test(ua)) browser = "Mozilla Firefox";
    else if (/MSIE|Trident/i.test(ua)) browser = "Internet Explorer";

    let os = "Computer";
    if (/Windows/i.test(ua)) os = "Windows";
    else if (/Macintosh|Mac OS/i.test(ua)) os = "macOS";
    else if (/Linux/i.test(ua) && !/Android/i.test(ua)) os = "Linux";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";

    let device = "Desktop";
    if (/iPad|Tablet/i.test(ua)) device = "Tablet";
    else if (/Mobi|Android|iPhone/i.test(ua)) device = "Mobile";

    return { browser, os, device, userAgent: ua.slice(0, 150) };
};
