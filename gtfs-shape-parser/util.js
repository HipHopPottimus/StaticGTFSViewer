import fs from "fs";
import papa from "papaparse";

export function parseCsv(path) {
    return new Promise((resolve, reject) => papa.parse(fs.createReadStream(path), 
        {
            complete: (results) => resolve(results),
            error: (e) => reject(e), header: true,
            transformHeader: header => header.trim()
        }
    ));
}