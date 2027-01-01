#!/usr/bin/env bash
# Temporary probe: once a second, what the kernel still has to write and where Chromium waits.
while true; do
  echo "=== $(date -u +%H:%M:%S.%N | cut -c1-12) $(grep -E '^(Dirty|Writeback):' /proc/meminfo | tr -s ' ' | tr '\n' ' ') io:$(head -1 /proc/pressure/io) cpu:$(head -1 /proc/pressure/cpu)"
  ps -eLo pid,tid,stat,wchan:32,comm,etimes | awk '$3 ~ /^D/ {print "  blocked:", $0}'
  for pid in $(pgrep -f 'chrom.*--user-data-dir' | head -40); do
    args="$(tr '\0' ' ' < "/proc/${pid}/cmdline" 2>/dev/null | cut -c1-200)"
    case "${args}" in
      *--type=*) continue ;;
    esac
    echo "  browser ${pid} etime=$(ps -o etimes= -p "${pid}") syscall=$(sudo cat "/proc/${pid}/syscall" 2>/dev/null | cut -d' ' -f1)"
    sudo cat "/proc/${pid}/stack" 2>/dev/null | head -8 | sed 's/^/    /'
    for tid in $(ls "/proc/${pid}/task" 2>/dev/null); do
      state="$(awk '{print $3}' "/proc/${pid}/task/${tid}/stat" 2>/dev/null)"
      if [ "${state}" = "D" ]; then
        echo "    thread ${tid} $(cat "/proc/${pid}/task/${tid}/comm" 2>/dev/null) in D:"
        sudo cat "/proc/${pid}/task/${tid}/stack" 2>/dev/null | head -10 | sed 's/^/      /'
      fi
    done
  done
  sleep 1
done
