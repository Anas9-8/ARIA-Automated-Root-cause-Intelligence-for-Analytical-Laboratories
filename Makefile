# Run "make start" to install everything and open the dashboard.
.PHONY: start test data docker

.venv: requirements.txt
	python3 -m venv .venv
	.venv/bin/pip install -q -r requirements.txt
	touch .venv

start: .venv
	@echo "Open http://localhost:8000 in your browser"
	.venv/bin/uvicorn src.api.main:app --port 8000

test: .venv
	.venv/bin/python -m pytest -q

data: .venv
	.venv/bin/python data/synthetic/generate.py
	.venv/bin/python -m data.synthetic.patient_day
	.venv/bin/python -m data.synthetic.page_data

docker:
	docker compose up --build
