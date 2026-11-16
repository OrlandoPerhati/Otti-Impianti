import "expo-sqlite/localStorage/install";
import * as SecureStore from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { createChunkedSessionStorage } from "./chunkedSessionStorage";
import { createRememberedStorage, memoryStore } from "./sessionPreference";

const options = {keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
const protectedStorage = createChunkedSessionStorage({
  getItemAsync: key => SecureStore.getItemAsync(key, options),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value, options),
  deleteItemAsync: key => SecureStore.deleteItemAsync(key, options),
}, globalThis.localStorage, randomUUID);
export const authStorage = createRememberedStorage(protectedStorage,memoryStore());
