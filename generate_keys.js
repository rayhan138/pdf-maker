import fs from 'fs';
import crypto from 'crypto';

const NUM_KEYS = 1000;
const OUTPUT_FILE = 'keys.csv';

function generateLicenseKey() {
    // Generate a key in format XXXX-XXXX-XXXX-XXXX
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let key = '';
    for (let i = 0; i < 4; i++) {
        let chunk = '';
        for (let j = 0; j < 4; j++) {
            chunk += chars.charAt(crypto.randomInt(0, chars.length));
        }
        key += chunk;
        if (i < 3) key += '-';
    }
    return key;
}

const keys = new Set();
while (keys.size < NUM_KEYS) {
    keys.add(generateLicenseKey());
}

// Supabase CSV format: key, is_used
let csvContent = 'key,is_used\n';

keys.forEach(key => {
    csvContent += `${key},false\n`;
});

fs.writeFileSync(OUTPUT_FILE, csvContent);
console.log(`Successfully generated ${NUM_KEYS} unique keys to ${OUTPUT_FILE}`);
