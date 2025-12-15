const express = require("express");
const { InfluxDB, Point } = require('@influxdata/influxdb-client');

// InfluxDBの接続情報
const url = "http://influxdb:8086";
const token = 'mytoken'
const org = 'CMN'
const bucket = 'lpwa'
// InfluxDBクライアントの作成
const client = new InfluxDB({ url: url, token: token });
// 書き込みAPI
const writeApi = client.getWriteApi(org, bucket, 'ms');
// クエリAPI
const queryApi = client.getQueryApi(org);

// Expressサーバの作成
const app = express();


// webサーバ接続確認    
app.get("/", (req, res) => {
    res.send("Hello World");
});

// メッセージの追加
app.get('/message', async (req, res) => {
    try {
        const message = req.query.message;
        const id = req.query.id;
        // データの作成
        const point = new Point("message")
            .tag("id", id)
            .stringField("message", message)
            .floatField("number", Math.random() * 100)
        // webAPI内部のバッファにデータを追加
        writeApi.writePoint(point);
        // webAPI内部のバッファをフラッシュ，実際にInfluxDBにデータを書き込み
        await writeApi.flush();
        res.status(200).json({ status: 200, result: "メッセージを追加しました", message });
    } catch (error) {
        console.error(error);
        res.status(500).json({ status: 500, error: "サーバーエラーが発生しました", message });
    }
});

// メッセージの取得
app.get('/check_message', async (req, res) => {
    try {
        const id = req.query.id;

        let query = `
        from(bucket: "${bucket}")
          |> range(start: -1h)
          |> filter(fn: (r) => r._measurement == "message")
        `;

        if (id) {
            query += `
          |> filter(fn: (r) => r.id == "${id}")
            `;
        }

        query += `
          |> pivot(
              rowKey: ["_time"],
              columnKey: ["_field"],
              valueColumn: "_value"
          )
          |> sort(columns: ["_time"], desc: true)
          |> limit(n: 1)
        `;

        const results = [];

        for await (const { values, tableMeta } of queryApi.iterateRows(query)) {
            const obj = tableMeta.toObject(values);

            results.push({
                time: obj._time,
                id: obj.id,
                message: obj.message,
                number: obj.number
            });
        }

        if (results.length === 0) {
            return res.status(404).json({
                status: 404,
                message: "データが存在しません",
                result: []
            });
        }

        res.status(200).json({
            status: 200,
            data: results
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            status: 500,
            error: "サーバーエラーが発生しました"
        });
    }
});

app.get('/all_message', async (req, res) => {
    try {
        const id = req.query.id;

        let query = `
        from(bucket: "${bucket}")
          |> range(start: -1h)
          |> filter(fn: (r) => r._measurement == "message")
        `;

        if (id) {
            query += `
          |> filter(fn: (r) => r.id == "${id}")
            `;
        }

        query += `
          |> pivot(
              rowKey: ["_time"],
              columnKey: ["_field"],
              valueColumn: "_value"
          )
          |> sort(columns: ["_time"], desc: true)
        `;

        const results = [];

        for await (const { values, tableMeta } of queryApi.iterateRows(query)) {
            const obj = tableMeta.toObject(values);

            results.push({
                time: obj._time,
                id: obj.id,
                message: obj.message,
                number: obj.number
            });
        }


        if (results.length === 0) {
            return res.status(404).json({
                status: 404,
                message: "データが存在しません"
            });
        }

        res.status(200).json({
            status: 200,
            count: results.length,
            data: results
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            status: 500,
            error: "サーバーエラーが発生しました"
        });
    }
});




// APIポート指定
const port = process.env.PORT || 3000;

// APIサーバ起動
app.listen(port, () => {
    console.log("Express WebApi listening on port " + port);
});