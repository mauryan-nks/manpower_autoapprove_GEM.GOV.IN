
const express = require("express");
const axios = require("axios");
const multer = require("multer");
const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;

const upload = multer({
    dest: "uploads/"
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

/* ================= HOME PAGE ================= */

app.get("/", (req, res) => {
    res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>GeM Bulk Bid Panel</title>
<script src="https://cdn.tailwindcss.com"></script>
</head>

<body class="bg-gradient-to-br from-red-50 via-white to-red-100 min-h-screen flex items-center justify-center p-6">

<div class="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-red-100 p-8">

    <div class="text-center mb-8">
        <h1 class="text-4xl font-extrabold text-red-600">GeM Bulk Bid Panel</h1>
        <p class="text-gray-500 mt-2">Upload CSV and process all bid_process_id automatically</p>
    </div>

    <form action="/send" method="POST" enctype="multipart/form-data" class="space-y-5">

        <div>
            <label class="block font-semibold text-gray-700 mb-2">CSRF Token</label>
            <input type="text" name="csrf_bd_gem_nk" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none">
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">Bid ID</label>
            <input type="text" name="bid_id" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none">
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">Left Seller</label>
            <input type="text" name="leftseller" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none">
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">Action Type</label>
            <select name="action_type" id="actionType" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none">
                <option value="qualify">Qualify</option>
                <option value="reject">Reject</option>
            </select>
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">Message</label>
            <textarea name="rejection_message" rows="4" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none" placeholder="Enter message"></textarea>
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">CI Session</label>
            <textarea name="ci_session" rows="3" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-red-500 outline-none"></textarea>
        </div>

        <div>
            <label class="block font-semibold text-gray-700 mb-2">CSV File</label>
            <input type="file" name="csvfile" accept=".csv" required
            class="w-full border border-gray-300 rounded-xl px-4 py-3 bg-gray-50">
            <p class="text-sm text-gray-500 mt-2">CSV must contain column name: bid_process_id</p>
        </div>

        <button type="submit"
        class="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 rounded-xl text-lg shadow-lg transition">
            Start Bulk Processing
        </button>

    </form>

</div>

</body>
</html>
    `);
});

/* ================= PROCESS ================= */

app.post("/send", upload.single("csvfile"), async (req, res) => {
    try {
        const {
            csrf_bd_gem_nk,
            bid_id,
            leftseller,
            ci_session,
            action_type,
            rejection_message
        } = req.body;

        let bidIds = [];

        await new Promise((resolve, reject) => {
            fs.createReadStream(req.file.path)
                .pipe(csv())
                .on("data", (row) => {
                    if (row.bid_process_id) {
                        bidIds.push(row.bid_process_id.trim());
                    }
                })
                .on("end", resolve)
                .on("error", reject);
        });

        let results = [];

        for (const bid_process_id of bidIds) {

            try {
                let postData;
                
                if (action_type === "reject") {
                    postData = new URLSearchParams({
                        bid_id: bid_id,
                        bid_process_id: bid_process_id,
                        status_val: "1",
                        comment_textarea: rejection_message,
                        compare_verify: "0",
                        reason: "Other - details indicated in the comment",
                        csrf_bd_gem_nk: csrf_bd_gem_nk
                    });
                } else {
                    postData = new URLSearchParams({
                        bid_id: bid_id,
                        bid_process_id: bid_process_id,
                        leftseller: leftseller,
                        status_val: "2",
                        comment_textarea: rejection_message,
                        reason: "",
                        IM_seller_status: "",
                        csrf_bd_gem_nk: csrf_bd_gem_nk
                    });
                }

                const response = await axios.post(
                    "https://bidplus.gem.gov.in/bidding/buyer/updatetechnicalqualifi/",
                    postData.toString(),
                    {
                        headers: {
                            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                            "X-Requested-With": "XMLHttpRequest",
                            "User-Agent": "Mozilla/5.0",
                            "Cookie": `
themeOption=0;
localeOption=en;
csrf_gem_cookie=${csrf_bd_gem_nk};
ci_session=${ci_session};
                            `.replace(/\n/g, " ")
                        },
                        timeout: 30000
                    }
                );

                results.push({
                    id: bid_process_id,
                    status: "SUCCESS"
                });

            } catch (err) {

                results.push({
                    id: bid_process_id,
                    status: "FAILED"
                });
            }
        }

        fs.unlinkSync(req.file.path);

        let rows = "";

        results.forEach(r => {
            rows += `
<tr class="border-b">
<td class="px-4 py-3">${r.id}</td>
<td class="px-4 py-3 font-bold ${r.status === "SUCCESS" ? "text-green-600" : "text-red-600"}">
${r.status}
</td>
</tr>
`;
        });

        res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Completed</title>
<script src="https://cdn.tailwindcss.com"></script>
</head>

<body class="bg-gray-100 min-h-screen p-8">

<div class="max-w-4xl mx-auto bg-white shadow-2xl rounded-2xl p-8">

<div class="text-center mb-8">
<h1 class="text-4xl font-bold text-red-600">Process Completed</h1>
<p class="text-gray-500 mt-2">${results.length} bid_process_id processed</p>
</div>

<div class="overflow-x-auto">
<table class="w-full border">
<thead class="bg-red-600 text-white">
<tr>
<th class="px-4 py-3 text-left">Bid Process ID</th>
<th class="px-4 py-3 text-left">Status</th>
</tr>
</thead>
<tbody>
${rows}
</tbody>
</table>
</div>

<a href="/"
class="block mt-8 text-center bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl">
Back To Home
</a>

</div>

</body>
</html>
        `);

    } catch (error) {
        res.send(`
<h1>Error</h1>
<pre>${error.message}</pre>
<a href="/">Go Back</a>
        `);
    }
});


app.listen(PORT, () => {
    console.log("Server running on http://localhost:" + PORT);
});
