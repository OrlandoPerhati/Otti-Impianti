CommonJS compatibility build

The archive contains official npm decode-uri-component 0.5.1 (MIT).
Upstream fixes GHSA-qr28-fpjm-wq7f using a linear replacement pass.
The only JavaScript adaptation changes export default function to
module.exports = function. Package type is commonjs and private is true.
This preserves the callable export required by query-string 7 in Expo Router 57.
The implementation otherwise matches upstream. License is included.

Official upstream package integrity
sha512-vWHQkXgg2cE3BB4rR0c+PYw9BCQzLoNIRMI7AunIkZst74tw/vpPp7VLoYtsR/cy1f55g3XDWUslfeCZjiZJyA==

The @expo/fingerprint minimatch override uses a patched 11.x version. Its
Minimatch construction, negation and path matching are covered by compatibility
tests and the Expo fingerprint command.
