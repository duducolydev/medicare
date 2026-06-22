/**
 * Génère une paire de clés RSA-2048 pour JaaS.
 * - Enregistre la clé privée dans jaas-private-key.pem (remplace l'existante)
 * - Affiche la clé publique à coller dans le tableau de bord JaaS
 *
 * Usage : node gen-jaas-key.js
 */
const { generateKeyPairSync } = require('crypto');
const fs   = require('fs');
const path = require('path');

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding:  { type: 'spki',  format: 'pem' },
});

const privPath = path.join(__dirname, 'jaas-private-key.pem');
fs.writeFileSync(privPath, privateKey, 'utf8');

console.log('✅  Clé privée enregistrée dans :', privPath);
console.log('');
console.log('='.repeat(72));
console.log('CLEF PUBLIQUE — copiez tout le bloc ci-dessous dans JaaS');
console.log('='.repeat(72));
console.log(publicKey);
console.log('='.repeat(72));
console.log('');
console.log('Étapes suivantes :');
console.log('  1. Allez sur https://jaas.8x8.vc  →  API Keys');
console.log('  2. Cliquez "Add new API Key" (ou équivalent)');
console.log('  3. Collez la clé publique ci-dessus et validez');
console.log('  4. Copiez le KEY ID généré (ex: abc123-MyKey)');
console.log('  5. Mettez à jour JAAS_API_KEY_ID dans backend/.env');
console.log('  6. Redémarrez le serveur backend');
