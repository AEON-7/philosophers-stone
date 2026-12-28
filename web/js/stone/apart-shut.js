// The first thing that happens in the room of a fetched realm.  The rules of the page (server/realms.py) refuse every request to the outside, but they do not know
// about the channels for video calls, which not every browser lets a page switch off by rule.  So those are taken away before the realm is loaded, and it cannot
// fetch itself a fresh window that still has them: the same rules refuse a frame that is written by a program (trusted types).
for (const n of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection', 'RTCDataChannel', 'RTCIceTransport', 'RTCDtlsTransport', 'WebTransport', 'WebSocket', 'WebSocketStream', 'EventSource', 'TCPSocket', 'UDPSocket']) {
  try { Object.defineProperty(globalThis, n, { value: undefined, writable: false, configurable: false }); } catch (e) { if (globalThis[n]) throw e; }
}
