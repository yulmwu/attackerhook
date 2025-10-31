# Attacker Hook

Provides lightweight HTTP-based webhooks for CTF challenges. (no dashboard)

## Features

- Log all traffic below the `/` routing. (except `/api/logs`)
- View logs sent via `/api/logs` endpoint.
    - `head`, `tail` query parameters supported. (e.g., `/api/logs?tail=10`, `/api/logs?head=5`)
- View logs in Discord via webhook integration. (environment variable: `DISCORD_WEBHOOK_URL`)
- Logs are stored in the `logs/` directory.

## Setup

```shell
# export PORT=3000
# export DISCORD_WEBHOOK_URL=your_discord_webhook_url_here

docker compose up -d
```

## Usage

Send a POST request to the root endpoint `/` with your desired payload. For example:

```shell
> curl -X POST http://localhost:3000/ -d '{"event":"test_event","data":"sample_data"}' -H "Content-Type: application/json"
OK
```

You can then view the logs by accessing the `/api/logs` endpoint:

```shell
> curl http://localhost:3000/api/logs?tail=1

{
  "logs": [
    {
      "requestNumber": 36,
      "timestamp": "2025-10-31T12:56:49.255Z",
      "method": "POST",
      "url": "/",
      "protocol": "http",
      "httpVersion": "1.1",
      "remoteAddress": "::1",
      "headers": {
        "host": "localhost:3000",
        "user-agent": "curl/8.7.1",
        "accept": "*/*",
        "content-type": "application/json",
        "content-length": "43"
      },
      "queryParameters": {},
      "body": "{\"event\":\"test_event\",\"data\":\"sample_data\"}",
      "bodyHexdump": "00000000  7b 22 65 76 65 6e 74 22 3a 22 74 65 73 74 5f 65   {\"event\":\"test_e\n00000010  76 65 6e 74 22 2c 22 64 61 74 61 22 3a 22 73 61   vent\",\"data\":\"sa\n00000020  6d 70 6c 65 5f 64 61 74 61 22 7d                  mple_data\"}\n"
    }
  ],
  "mode": "tail",
  "count": 1
}
```

or view logs in Discord if the webhook URL is set.

![Discord Log Example](images/1_discord_webhook.png)

or view logs with HTML formatting (`pretty` parameter):

![HTML Log Example](images/2_html_formatting.png)

## To use it more effectively in CTF challenges

- Running on a server with a public IP address, such as AWS EC2, GCP Compute Engine.
- Implement real-time monitoring through features such as WebSocket by modifying it yourself.
