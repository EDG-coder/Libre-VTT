// Le sole funzioni di Yjs che servono al server di gioco per tenere i documenti condivisi: unire gli aggiornamenti e
// calcolare quello che manca a chi si collega. Si costruisce con «npm run build» → condiviso/yjs-server.js.
export { mergeUpdates, diffUpdate, encodeStateVectorFromUpdate } from 'yjs';
