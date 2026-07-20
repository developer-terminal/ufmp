import json
data = json.load(open('d:/2.0/src/data/mari_students.json', encoding='utf-8'))
st = data[0]
print(f"Name: {st['name']}")
print(f"academicFee: ${st['academicFee']}")
print(f"paidFee: ${st['paidFee']}")
print(f"pendingFee: ${st['pendingFee']}")
print(f"paymentStatus: {st['paymentStatus']}")
print(f"yearFees: {json.dumps(st['yearFees'], indent=2)}")
print(f"installments count: {len(st['paymentHistory'])}")
if st['paymentHistory']:
    print(f"First installment: {json.dumps(st['paymentHistory'][0], indent=2)}")
