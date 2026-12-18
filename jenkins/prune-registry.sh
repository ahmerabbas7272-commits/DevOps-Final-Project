#!/bin/bash
# Deletes old releases from the image registry. Usage: prune-registry.sh <tag to keep>...
# The server's disk is small, and a full disk makes Kubernetes stop every pod.
set -euo pipefail
registry=http://localhost:5001/v2
accept='Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json, application/vnd.docker.distribution.manifest.list.v2+json'
digest() { curl -fsSI -H "$accept" "$registry/$1/manifests/$2" | tr -d '\r' | awk 'tolower($1) == "docker-content-digest:" { print $2 }'; }

for image in susms-backend susms-migrate susms-frontend; do
  # An unchanged image has the same digest under every tag, so compare digests and not only names.
  keep=$(for tag in "$@"; do digest $image "$tag" || true; done)
  for tag in $(curl -fsS "$registry/$image/tags/list" | jq -r '.tags[]?'); do
    old=$(digest $image "$tag" || true)
    if [ -n "$old" ] && ! grep -qxF "$old" <<< "$keep"; then
      curl -fsS -X DELETE "$registry/$image/manifests/$old" || true
      echo "Removed $image:$tag"
    fi
  done
done

docker exec registry-registry-1 registry garbage-collect --delete-untagged /etc/distribution/config.yml > /dev/null
# It remembers deleted layers until it restarts.
docker restart registry-registry-1 > /dev/null
