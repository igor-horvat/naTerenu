#!/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

ukupno=0
temp=0

# primjer kako procitati liniju po liniju i pokrenuti ih
# while read -r line; do  eval ${line}; done < $(dirname ${0})"/basicExports.sh"
# source poziva shell i mogu se koristiti njegove varijable
source $(dirname ${0})"/basicExports.sh"
cd ${HOMEDIR}

for i in $(find .vscode/* mysql/*/*.sql mysql/*/*/*.sql bin/* test/* -print);
do
  temp=`wc -l $i | awk '{ print $1 }'`
  echo "$i = $temp"
  ukupno=$(($ukupno+$temp))
done
for i in $(find src/*.ts src/*/*.ts src/*/*/*.ts src/*/*/*/*.ts src/*/*/*/*/*.ts -print);
do
  temp=`wc -l $i | awk '{ print $1 }'`
  echo "$i = $temp"
  ukupno=$(($ukupno+$temp))
done
for i in $(find *.json *.md .gitignore .editorconfig .eslintignore .eslintrc.js -print | grep -v 'package-lock.json'); do
   temp=$(wc -l $i | awk '{ print $1 }')
  echo "$i = $temp"
  ukupno=$(($ukupno+$temp))
done
echo "UKUPNO = $ukupno"
