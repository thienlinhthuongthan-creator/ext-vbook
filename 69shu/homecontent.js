load("config.js");

// v16 - tat ca tab trang chu keo xuong cuoi deu tai them duoc.
// Truoc day homecontent bo qua tham so page va luon tra next=null,
// nen vBook chi hien trang 1 roi dung.
//
// Kiem chung live 4/12/2026:
// - Cac tab dang /novels/<loai>_<cat>_<trangthai>_<trang>.htm co
//   trang 2 that bang cach doi _1.htm thanh _2.htm (50 truyen/trang,
//   tieu de dau trang khac trang 1).
// - /novels/female (~100 truyen) va /novels/male (~87 truyen) la mot
//   danh sach duy nhat: /female/2/ va /male/2/ deu 404, ?page=2 tra
//   lai nguyen danh sach goc. Vi vay ext chia danh sach nay thanh
//   tung dot 30 truyen de keo xuong cuoi van hien them, dung nhu
//   trai nghiem cua cac ext khac, ma khong goi URL trang 2 khong co.
var CHANNEL_PAGE_SIZE = 30;

function isChannelTab(url) {
  return /\/novels\/(female|male)\/?$/.test(String(url || ""));
}

function homePageUrl(url, page) {
  var pageUrl = String(url || "");
  if (page <= 1 || isChannelTab(pageUrl)) return pageUrl;

  if (/_\d+\.htm$/.test(pageUrl)) {
    return pageUrl.replace(/_\d+\.htm$/, "_" + page + ".htm");
  }
  return pageUrl;
}

function loadHomeList(url) {
  var doc = getDoc(url, 0);
  var list = doc ? parseListDoc(doc) : [];

  if (!list.length && doc && is404Doc(doc)) {
    return { error404: true, list: [], doc: doc };
  }

  if (!list.length) {
    // 69shu hay chan phien moi bang Cloudflare. Thu mot lan bang
    // browser co cho Turnstile, giong genrecontent.js.
    try {
      var bdoc = getBrowserDoc(url, 60000);
      if (bdoc) {
        if (is404Doc(bdoc)) return { error404: true, list: [], doc: bdoc };
        var blist = parseListDoc(bdoc);
        if (blist.length) return { error404: false, list: blist, doc: bdoc };
        doc = bdoc;
      }
    } catch (e) {}
  }

  return { error404: false, list: list, doc: doc };
}

function hasNextHomePage(doc, url, page, listLength) {
  // Trang .htm day 50 truyen thi con trang sau. Neu ngan hon, van
  // kiem tra link "trang sau" that trong HTML de khong dung som.
  if (listLength >= 30) return true;
  if (!doc) return false;

  var expected = homePageUrl(url, page + 1);
  var links = sel(doc, "a[href]");
  for (var i = 0; i < links.length; i++) {
    var href = absUrl(attr(links[i], "href"));
    var text = txt(links[i]);
    if (href === expected) return true;
    if (text === "下一页" || text === "下页" || text.toLowerCase() === "next") {
      if (href && href !== String(url)) return true;
    }
  }
  return false;
}

function execute(url, page) {
  var pageNum = parseInt(page, 10);
  if (!pageNum || pageNum < 1) pageNum = 1;

  var pageUrl = homePageUrl(url, pageNum);
  var r = loadHomeList(pageUrl);

  if (r.error404) {
    if (pageNum > 1) return Response.success([], null);
    return Response.error("Muc nay khong con tren 69shu (trang 404).");
  }

  if (!r.list.length) {
    if (pageNum > 1) return Response.success([], null);
    return Response.error("Danh sach rong - 69shu dang chan kiem tra Cloudflare. Mo trang 69shu trong trinh duyet cua vBook, vuot qua o 'Xac minh ban la con nguoi', roi bam lai muc nay.");
  }

  if (isChannelTab(url)) {
    var start = (pageNum - 1) * CHANNEL_PAGE_SIZE;
    if (start >= r.list.length) return Response.success([], null);
    var end = Math.min(start + CHANNEL_PAGE_SIZE, r.list.length);
    var nextChannel = end < r.list.length ? String(pageNum + 1) : null;
    return Response.success(r.list.slice(start, end), nextChannel);
  }

  var next = hasNextHomePage(r.doc, url, pageNum, r.list.length)
    ? String(pageNum + 1)
    : null;
  return Response.success(r.list, next);
}
