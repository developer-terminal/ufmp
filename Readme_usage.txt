VPS USAGE FILE FOR UFMP

==== Project Directory =====

cd ~/ufm-deploy-new

===== To Push Data into Github ======

npm test
npm run build
git add .
git commit -m "describe your changes"
git push origin main

====== To Pull that updated repo from github to VPS ==========

cd ~/ufm-deploy-new
git pull origin main
npm ci
npm run build


rsync -a --delete \
  --exclude='.git' \
  --exclude='.env' \
  --exclude='uploads/' \
  --exclude='storage/' \
  --exclude='.well-known/' \
  --exclude='ecosystem.config.cjs' \
  ~/ufm-deploy-new/ \
  /home/universityfeeportal/htdocs/universityfeeportal.tech/


pm2 restart feeflow --update-env

--------- to verfiy ---------

curl -s http://127.0.0.1:4000/api/health
pm2 status

======== To Delete University Based Fee Records ==========

set -a
source /home/universityfeeportal/htdocs/universityfeeportal.tech/.env
set +a

npx tsx scripts/clear-university-students.ts --university PSU

npx tsx scripts/clear-university-students.ts --university PSU

npx tsx scripts/clear-university-students.ts --university PSU --confirm


