#!/bin/bash

BASE_URL="https://www.miaoda.cn/api/miaoda/app/sandbox/file"
COOKIES="miaoda_server_affinity=1779462649.114.5604.921235|9ba25195e96d0885e1494867ecde66ab; md_device_token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkZXZpY2UtYnRmeWNjNzhuYndnIiwiaWF0IjoxNzc5NDYyNjQ4fQ.jLxzdHbtJdyYWJwb1pVBqHe1b81BEUqF2cO_HLj9Lxc; Hm_lvt_97d5a817ec6d009a69d9b9158a1a09dc=1779462648; HMACCOUNT=F724687ABAF8D4C0; __bid_n=19e503d3492460873ca14b; md_consoletoken=05fa1798e71a4f848deabfaf9ca17733; gravity_client_id=19e503d347d447-0c8c546feb934b8-7e433c49-1296000-19e503d347e9e5; Hm_lpvt_97d5a817ec6d009a69d9b9158a1a09dc=1779800878; ab_sr=1.0.1_YTc1NGMwNDM1OGQ4MmE0N2M5OWEzYTc5MDY2NDk4NGM5ZDUxYmYzYjMzOWI0Yjg4ZTQ3MjllZDA2ODk2NTA3ZmNmMjM3YjBhMWRkMTFkZmZjZjU5ODFiYWZhOTk2MmZiOTk0MGFhMDQyYThiZDcyNTFmMGM0NDFjNjhhNTAyMjFiYmEzMmFiMzg0OGIyY2I0NTI2NTAzYWIyNjQ1ZWNiMA=="

download_file() {
    local remote_path="$1"
    local local_path="$2"

    local dir=$(dirname "$local_path")
    mkdir -p "$dir"

    echo "Downloading: $remote_path -> $local_path"

    local response=$(curl -s \
        -H 'Accept: application/json, text/plain, */*' \
        -H 'Accept-Language: zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6' \
        -H 'Connection: keep-alive' \
        -b "$COOKIES" \
        -H 'Referer: https://www.miaoda.cn/projects/app-bah7gvt5qznl' \
        -H 'Sec-Fetch-Dest: empty' \
        -H 'Sec-Fetch-Mode: cors' \
        -H 'Sec-Fetch-Site: same-origin' \
        -H 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0' \
        -H 'X-Request-By: MIAODA' \
        -H 'x-app-id: app-bah7gvt5qznl' \
        -H 'x-lang: zh-CN' \
        -H 'x-m-swimlane: team-live' \
        -H 'x-space-id: personal' \
        "$BASE_URL?path=$remote_path")

    if [ $? -eq 0 ]; then
        local content=$(echo "$response" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['content'])" 2>/dev/null)
        if [ -n "$content" ]; then
            echo "$content" > "$local_path"
            echo "Successfully downloaded: $local_path"
        else
            echo "Failed to parse content for: $remote_path"
        fi
    else
        echo "Failed to download: $remote_path"
    fi
}

if [ ! -f "files.json" ]; then
    echo "Error: files.json not found!"
    exit 1
fi

echo "Reading files.json and filtering out .skills directory..."

while IFS= read -r line; do
    if echo "$line" | grep -q '"path":'; then
        remote_path=$(echo "$line" | sed 's/.*"path": "\([^"]*\)".*/\1/')

        if echo "$remote_path" | grep -q "\.skills"; then
            continue
        fi

        if echo "$line" | grep -q '"type": "directory"'; then
            continue
        fi

        local_path=$(echo "$remote_path" | sed 's|/workspace/app-bah7gvt5qznl/||')

        if [ ! -z "$local_path" ] && [ "$local_path" != "$remote_path" ]; then
            download_file "$remote_path" "$local_path"
        fi
    fi
done < <(grep -E '"path":|"type":' files.json | paste -d ' ' - -)

echo "Download completed!"