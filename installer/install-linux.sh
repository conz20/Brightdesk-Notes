#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
TERMS_FILE="$SCRIPT_DIR/TERMS_AND_CONDITIONS.txt"
if [[ ! -f "$TERMS_FILE" ]]; then
  TERMS_FILE="$SCRIPT_DIR/Brightdesk-Linux-TERMS_AND_CONDITIONS.txt"
fi
mapfile -t DEB_FILES < <(find "$SCRIPT_DIR" -maxdepth 1 -type f -name 'brightdesk-*.deb' -print | sort)

if [[ ! -f "$TERMS_FILE" ]]; then
  echo "Brightdesk terms file is missing: $TERMS_FILE" >&2
  exit 1
fi
if [[ ${#DEB_FILES[@]} -ne 1 ]]; then
  echo "Place exactly one Brightdesk .deb installer beside this script." >&2
  exit 1
fi

# Save the agreement given below in the same record the product writes itself, so it does not ask this person again.
# The product compares the checksum with its own Terms and still asks if they differ.
save_agreement() {
  local name folder='' word config_home digest directory
  local as_person=()
  name="$(basename -- "${DEB_FILES[0]}")"
  [[ "$name" =~ ^(brightdesk(-[a-z]+)+)-[0-9] ]] || return 1
  for word in ${BASH_REMATCH[1]//-/ }; do folder+="${folder:+ }${word^}"; done
  # The Suite keeps its data under its package name instead of its display name.
  if [[ "$folder" == 'Brightdesk Office Suite' ]]; then folder=brightdesk-suite; fi

  config_home="${XDG_CONFIG_HOME:-$HOME/.config}"
  if [[ $EUID -eq 0 && -n "${SUDO_USER:-}" && "$SUDO_USER" != root ]]; then
    # The whole script was started with sudo: save it for the person who agreed, not for root.
    config_home="$(getent passwd "$SUDO_USER" | cut -d: -f6)" || return 1
    [[ -n "$config_home" ]] || return 1
    config_home+='/.config'
    as_person=(sudo -u "$SUDO_USER")
  fi

  digest="$(sha256sum -- "$TERMS_FILE" | cut -d' ' -f1)" || return 1
  directory="$config_home/$folder"
  ${as_person[@]+"${as_person[@]}"} mkdir -p -- "$directory" || return 1
  printf '{\n  "accepted": true,\n  "termsVersion": "1.0",\n  "termsSha256": "%s",\n  "acceptedAt": "%s",\n  "acceptedIn": "linux-installer"\n}\n' \
    "$digest" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" |
    ${as_person[@]+"${as_person[@]}"} sh -c 'umask 077; cat > "$1"; chmod 600 "$1"' sh "$directory/terms-acceptance.json"
}

printf '\nBRIGHTDESK — TERMS AND CONDITIONS\n\n'
cat "$TERMS_FILE"
printf '\nDo you agree to these Terms and Conditions and want to continue installing Brightdesk?\n'
read -r -p 'Choose Yes or No [y/N]: ' answer
case "${answer,,}" in
  y|yes) ;;
  *) echo "You did not agree. Brightdesk has not been installed."; exit 1 ;;
esac

if ! command -v apt-get >/dev/null 2>&1; then
  echo "This installer requires a Debian/Ubuntu system with apt-get." >&2
  exit 1
fi
if sudo apt-get install -y "${DEB_FILES[0]}"; then
  # Not being able to save the record never fails the installation: the product then asks when it opens.
  save_agreement 2>/dev/null || true
  echo "Brightdesk installation completed. You can now launch Brightdesk from your applications menu."
else
  install_status=$?
  echo "Linux package installation failed with exit code $install_status." >&2
  exit "$install_status"
fi
