#!/bin/bash
# Prints the name that CI saves the photos under. It changes whenever a photo is
# added, replaced or removed. Shared by the workflows so the names always match.
set -euo pipefail

hash=$(git lfs ls-files --long | cut -d ' ' -f 1 | sort | sha256sum | cut -d ' ' -f 1)
echo "photos-$hash"
