use std::cell::UnsafeCell;

struct Page { path: &'static [u8], data: &'static [u8], tab: i32 }
include!(env!("YODA_PAGES"));

thread_local! { static INPUT: UnsafeCell<[u8; 256]> = const { UnsafeCell::new([0; 256]) }; }

#[no_mangle]
pub extern "C" fn input() -> *mut u8 { INPUT.with(|s| s.get().cast()) }

#[no_mangle]
pub extern "C" fn lookup(len: usize) -> i32 {
    if len > 256 { return -1; }
    INPUT.with(|s| {
        // The host fills this buffer synchronously before every lookup.
        let key = unsafe { &*s.get() };
        let path = match &key[..len] { b"/index.html" => &b"/"[..], other => other };
        PAGES.binary_search_by(|p| p.path.cmp(path)).map_or(-1, |n| n as i32)
    })
}
#[no_mangle]
pub extern "C" fn content(id: usize) -> *const u8 { PAGES[id].data.as_ptr() }
#[no_mangle]
pub extern "C" fn size(id: usize) -> usize { PAGES[id].data.len() }
#[no_mangle]
pub extern "C" fn direction(from: usize, to: usize, back: bool) -> i32 {
    let (a,b) = (PAGES[from].tab, PAGES[to].tab);
    if a >= 0 && b >= 0 && a != b { (b-a).signum() }
    else if back { -1 } else { 1 }
}
