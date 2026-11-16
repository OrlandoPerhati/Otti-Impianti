const PREFERENCE_KEY = "otti.auth.remember.v1";
let remember = true;
try {remember = globalThis.localStorage?.getItem(PREFERENCE_KEY) !== "false";} catch {}
export function rememberSignIn() {return remember;}
export function setRememberSignIn(value: boolean) {
  remember = value;
  try {globalThis.localStorage?.setItem(PREFERENCE_KEY,String(value));} catch {}
}

type Store = {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
};
export function memoryStore(): Store {
  const values = new Map<string,string>();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value);},removeItem:key=>{values.delete(key);}};
}
/** Unchecked: browser-tab storage or native process memory. Checked: existing protected storage. */
export function createRememberedStorage(persistent: Store, temporary: Store, shouldRemember = rememberSignIn) {
  let pending: Promise<unknown> = Promise.resolve();
  function run<T>(operation: () => Promise<T>) {
    const result = pending.then(operation,operation);
    pending = result.catch(()=>{});
    return result;
  }
  return {
    getItem: (key: string) => run(async()=>await temporary.getItem(key) ?? (shouldRemember() ? await persistent.getItem(key) : null)),
    setItem: (key: string,value: string) => run(async()=>{
      if (shouldRemember()) {await persistent.setItem(key,value);await temporary.removeItem(key);}
      else {await persistent.removeItem(key);await temporary.setItem(key,value);}
    }),
    removeItem: (key: string) => run(async()=>{await persistent.removeItem(key);await temporary.removeItem(key);}),
  };
}
